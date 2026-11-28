/** Frozen planner limits. No dates, no DOM. */

export const CONFIG = Object.freeze({
  revisionMinutes: 15,
  mockMinutes: 120,
  minChunk: 25,
  studyUnit: Object.freeze({ 1: 60, 2: 50, 3: 40, 4: 30, 5: 25 }),
  sessionFactor: 6,
  revisionOffsets: Object.freeze([1, 3, 7]),
  watchRatio: 0.75,
  heavyRatio: 0.85,
  heavyStreak: 5,
  sustainHours: 8,
  maxTopics: 60,
  maxTopicName: 80,
  maxHorizon: 365,
  maxTopicsText: 20000,
  maxBackupBytes: 2 * 1024 * 1024,
  maxErrors: 3,
  maxDayTasks: 300,
  duplicateMs: 2000,
  fuzzyDistance: 2,
  minutesPerHour: 60,
  msPerDay: 86400000,
  percent: 100,
  hoursMin: 1,
  hoursMax: 12,
  confidenceMin: 1,
  confidenceMax: 5,
  defaultConfidence: 3,
  revisionLong: 2,
  revisionLongFrom: 4,
  revisionShort: 1,
  revisionShortFrom: 2,
  mockOneFrom: 8,
  mockTwoFrom: 18,
  idLimit: 240,
  messageLimit: 400,
  hoursTextLimit: 6,
  updatedAtLimit: 40,
  spokenMinLetters: 2,
  spokenMaxWords: 8
});

export const MAX_TOPICS = CONFIG.maxTopics;
export const MAX_HORIZON = CONFIG.maxHorizon;

export const FILLERS = Object.freeze({
  hello: 1, hi: 1, hey: 1, okay: 1, ok: 1, um: 1, uh: 1, so: 1,
  like: 1, please: 1, yeah: 1, haan: 1, achha: 1, toh: 1
});

export const NUMBER_WORDS = Object.freeze({
  zero: 0, oh: 0, one: 1, two: 2, to: 2, too: 2, three: 3, four: 4, for: 4,
  five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5,
  weak: 1, shaky: 2, okay: 3, ok: 3, good: 4, strong: 5, solid: 5
});

export const HOUR_WORDS = Object.freeze({
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
  nine: 9, ten: 10, eleven: 11, twelve: 12,
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5,
  chhe: 6, che: 6, saat: 7, aath: 8, ath: 8, nau: 9, das: 10,
  gyarah: 11, gyaarah: 11, barah: 12
});

export const SMALL_WORDS = Object.freeze({ and: 1, or: 1, of: 1, the: 1, a: 1, an: 1 });
export const TASK_TYPES = Object.freeze({ study: 0, mock: 1, revision: 2 });

export const PILOT_COMMANDS = Object.freeze({
  today: 1, next: 1, tomorrow: 1, undo: 1, generate: 1, hours: 1, exam: 1,
  missed: 1, catchup: 1, progress: 1, done: 1, unknown: 1, feel: 1
});

export const BLOCKED_KEYS = Object.freeze({ __proto__: 1, constructor: 1, prototype: 1 });
