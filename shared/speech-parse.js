import { CONFIG, FILLERS, NUMBER_WORDS } from "./config.js";
import { titleCaseTopic, clampConfidence } from "./topics.js";

const DEVANAGARI_DIGITS = "०१२३४५६७८९";
const DEVANAGARI_NUMBERS = {
  "शून्य": "0", "एक": "1", "दो": "2", "तीन": "3", "चार": "4",
  "पाँच": "5", "पांच": "5", "छह": "6", "सात": "7", "आठ": "8", "नौ": "9", "दस": "10"
};
const DEVANAGARI_PHRASES = [
  ["एक दिन छूट गया", "ek din chhut gaya"],
  ["एक दिन छुट गया", "ek din chhut gaya"],
  ["आज क्या पढ़ना है", "aaj kya padhna hai"],
  ["आज क्या पढना है", "aaj kya padhna hai"],
  ["आगे क्या है", "aage kya hai"],
  ["कल क्या है", "kal kya hai"],
  ["मैं कैसा कर रहा हूँ", "main kaisa kar raha hoon"],
  ["मैं कैसा कर रहा हूं", "main kaisa kar raha hoon"],
  ["कैसा चल रहा है", "kaisa chal raha hai"],
  ["वापस करो", "wapas karo"],
  ["हो गया", "ho gaya"],
  ["खत्म", "khatam"],
  ["खतम", "khatam"],
  ["बनाओ", "banao"],
  ["कॉन्फिडेंस", "confidence"],
  ["कांफिडेंस", "confidence"],
  ["कान्फिडेंस", "confidence"],
  ["लेवल", "level"],
  ["डन", "done"],
  ["प्लान", "plan"],
  ["घंटे", "ghante"],
  ["घंटा", "ghante"]
];

/**
 * Fold Devanagari digits, number words, loanwords and command phrases.
 * Topic names in Devanagari are left as written.
 * @param {string} text
 * @returns {string}
 */
export function normalizeTranscript(text) {
  let value = String(text || "");
  value = value.replace(/[०-९]/g, function (digit) {
    const index = DEVANAGARI_DIGITS.indexOf(digit);
    return index < 0 ? digit : String(index);
  });
  DEVANAGARI_PHRASES.forEach(function (pair) {
    value = value.split(pair[0]).join(pair[1]);
  });
  return value.split(/(\s+)/).map(function (token) {
    const bare = token.replace(/^[।,.?!]+|[।,.?!]+$/g, "");
    if (!Object.prototype.hasOwnProperty.call(DEVANAGARI_NUMBERS, bare)) return token;
    return token.replace(bare, DEVANAGARI_NUMBERS[bare]);
  }).join("");
}

/**
 * @param {string} token
 * @returns {number|null}
 */
export function wordToNumber(token) {
  const cleaned = String(token || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!cleaned) return null;
  if (Object.prototype.hasOwnProperty.call(NUMBER_WORDS, cleaned)) return NUMBER_WORDS[cleaned];
  if (/^\d+$/.test(cleaned)) return parseInt(cleaned, 10);
  return null;
}

/**
 * @param {string} token
 * @returns {number}
 */
export function spokenConfidence(token) {
  const n = wordToNumber(token);
  if (n === null) return CONFIG.defaultConfidence;
  return clampConfidence(n);
}

function stripVoiceEdge(value) {
  return String(value || "").replace(/^[,\s]+|[.,;:!?\s]+$/g, "").replace(/\s+/g, " ").trim();
}

function collapseRepeats(words) {
  const list = words.slice();
  let guard = 0;
  while (guard < CONFIG.spokenMaxWords + CONFIG.spokenMaxWords) {
    guard += 1;
    if (!cutRepeatedSpan(list)) break;
  }
  return list;
}

function cutRepeatedSpan(list) {
  for (let size = Math.floor(list.length / 2); size >= 1; size -= 1) {
    for (let i = 0; i + size * 2 <= list.length; i += 1) {
      let same = true;
      for (let k = 0; k < size; k += 1) {
        if (list[i + k] !== list[i + size + k]) same = false;
      }
      if (same) {
        list.splice(i + size, size);
        return true;
      }
    }
  }
  return false;
}

function isRatingKey(word) {
  return word === "confidence" || word === "level" || word === "rating" || word === "score";
}

/**
 * @param {string} transcript
 * @returns {string}
 */
export function cleanSpokenTranscript(transcript) {
  const raw = String(transcript || "").toLowerCase().replace(/[’‘]/g, "").replace(/[,]/g, " , ").replace(/[^a-z0-9,\s\u0900-\u097F]/g, " ");
  const kept = [];
  raw.split(/\s+/).filter(Boolean).forEach(function (word) {
    const prev = kept[kept.length - 1];
    if (isRatingKey(prev)) {
      kept.push(word);
      return;
    }
    if (/^\d+$/.test(word)) return;
    kept.push(word);
  });
  return collapseRepeats(kept).filter(function (word, index, list) {
    if (word === ",") return true;
    if (FILLERS[word] && !isRatingKey(list[index - 1])) return false;
    return true;
  }).join(" ").replace(/\s+,/g, ",").replace(/,\s*/g, ", ").trim();
}

function spokenNameOk(name) {
  const letters = (String(name).match(/[a-z\u0900-\u097F]/gi) || []).length;
  const words = String(name).split(/\s+/).filter(Boolean).length;
  return letters >= CONFIG.spokenMinLetters && words <= CONFIG.spokenMaxWords && name.length <= CONFIG.maxTopicName;
}

function topicLineFromPiece(piece) {
  const match = /^(.*?)(?:\s+(?:confidence|level|rating|score)(?:\s+of)?\s+)([a-z0-9]+)\s*$/i.exec(piece);
  let named;
  let confidence = CONFIG.defaultConfidence;
  if (match) {
    named = stripVoiceEdge(match[1]);
    if (!named) return "";
    confidence = spokenConfidence(match[2]);
  } else if (/^(?:confidence|level|rating|score)(?:\s+of)?\s+[a-z0-9]+$/i.test(piece)) {
    return "";
  } else {
    named = piece;
  }
  const title = titleCaseTopic(named);
  if (!spokenNameOk(title)) return "";
  return title + " - " + confidence;
}

/**
 * Turn a spoken list into "Name - confidence" lines.
 * @param {string} transcript
 * @returns {string}
 */
export function parseSpokenTopics(transcript) {
  if (transcript === null || transcript === undefined) return "";
  const raw = cleanSpokenTranscript(normalizeTranscript(transcript));
  if (!raw) return "";
  const lines = [];
  raw.split(/\s*,\s*|\s+and\s+/i).forEach(function (part) {
    const piece = stripVoiceEdge(part);
    if (!piece) return;
    const line = topicLineFromPiece(piece);
    if (line) lines.push(line);
  });
  return lines.join("\n");
}

/**
 * Voice panel phases. "end" always leaves listening.
 * @param {string} phase
 * @param {string} action
 * @returns {string}
 */
export function voiceReducer(phase, action) {
  const current = phase === "listening" || phase === "thinking" || phase === "replied" || phase === "error" ? phase : "idle";
  if (action === "start") return "listening";
  if (action === "result" && current === "listening") return "thinking";
  if (action === "reply") return "replied";
  if (action === "error") return "error";
  if (action === "end" || action === "stop") return "idle";
  return current;
}

/**
 * Append topic lines, skipping a duplicate of the last line.
 * @param {string} existing
 * @param {string} addition
 * @returns {string}
 */
export function appendTopicLines(existing, addition) {
  let next = String(existing || "").replace(/\s+$/g, "");
  String(addition || "").split("\n").forEach(function (line) {
    const trimmed = line.trim();
    if (!trimmed) return;
    const last = next ? next.split("\n").pop() : "";
    if (last === trimmed) return;
    next = next ? next + "\n" + trimmed : trimmed;
  });
  return next;
}

/**
 * True when the same phrase arrives again inside the duplicate window.
 * @param {string} previous
 * @param {string} next
 * @param {number} previousAt
 * @param {number} now
 * @returns {boolean}
 */
export function isDuplicateTranscript(previous, next, previousAt, now) {
  const left = String(previous || "").trim().toLowerCase();
  const right = String(next || "").trim().toLowerCase();
  if (!right || left !== right) return false;
  if (typeof previousAt !== "number" || typeof now !== "number") return false;
  const gap = now - previousAt;
  return gap >= 0 && gap <= CONFIG.duplicateMs;
}
