// My words: her personal dictionary (Settings, Calls and audio). Names and project words speech-to-text often gets
// wrong ("HyperXite", "Halbach array", "Ansys Maxwell"). They feed three places:
// 1. Deepgram key terms, so the words are heard right (merged with the other key terms and her name, no repeats, capped).
// 2. The question matcher's list of her words, so a misheard word in a question still matches (qmatch.js).
// 3. The AI's instructions: these words are hers and the transcript may have them misheard.

// Deepgram key term prompting: each term is short, and the list is kept small (deepgram.js cleans and caps it too).
const MAX_TERMS = 50;
const MAX_WORDS = 100; // the most My words she can keep

// One word or short phrase, tidied. '' when it is not usable.
function cleanWord(w) {
  const t = String(w || '').replace(/[^\p{L}\p{N} .+#&/'-]/gu, ' ').replace(/\s+/g, ' ').trim();
  return t.length >= 2 && t.length <= 40 && /\p{L}/u.test(t) ? t : '';
}

// Her list, tidied: no blanks, no repeats (ignoring case; the first spelling wins), at most MAX_WORDS.
function cleanList(list) {
  const seen = new Set(); const out = [];
  for (const w of Array.isArray(list) ? list : String(list || '').split(',')) {
    const c = cleanWord(w); const k = c.toLowerCase();
    if (!c || seen.has(k)) continue;
    seen.add(k); out.push(c);
    if (out.length >= MAX_WORDS) break;
  }
  return out;
}

// All the words Deepgram should expect, most important first: her name, My words, the special words she typed, then
// the key terms in her fact sheet. No repeats (ignoring case), capped to `cap`.
function mergeKeyterms({ name = [], myWords = [], typed = [], facts = [] } = {}, cap = MAX_TERMS) {
  const typedList = Array.isArray(typed) ? typed : String(typed || '').split(',');
  return cleanList([...name, ...cleanList(myWords), ...typedList, ...facts]).slice(0, cap);
}

// Single lowercase words for the question matcher (5+ letters, like the words it learns from her fact sheet).
function matchVocab(myWords) {
  const out = new Set();
  for (const w of cleanList(myWords)) {
    const parts = w.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    const joined = parts.join('');
    if (parts.length > 1 && joined.length >= 5 && joined.length <= 24) out.add(joined); // "hyper xite" -> "hyperxite"
    for (const p of parts) if (p.length >= 5 && /[a-z]/.test(p)) out.add(p);
  }
  return out;
}

// A line for the AI's instructions ('' when the list is empty).
function promptLine(myWords) {
  const list = cleanList(myWords);
  return list.length ? `ME'S OWN WORDS (names and terms ME uses; speech-to-text may mishear them, so read close sounds as these words and spell them exactly like this): ${list.join(', ')}` : '';
}

module.exports = { MAX_TERMS, MAX_WORDS, cleanWord, cleanList, mergeKeyterms, matchVocab, promptLine };
