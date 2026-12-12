// Is what they just said a follow-up to her last answer? ("And then what?", "How did you measure that?",
// "Why did you choose that?", "What would you do differently?", "Can you go deeper on the magnets?")
// Free and instant: word patterns only, no AI call.
// A follow-up only counts when there is an answer to follow up on (hasContext), so the first question of a call never is one.
// New questions ("Tell me about a time...", "Tell me about yourself", "What is a Halbach array?") are never follow-ups.

// Words people say before the real question: "Okay, interesting. So..."
const LEAD = /^(?:(?:okay|ok|alright|all right|interesting|got it|gotcha|great|nice|cool|cool cool|wow|right|sure|i see|makes sense|that makes sense|that's (?:great|cool|interesting|awesome)|awesome|perfect|thanks|thank you|mm+|hm+|uh+|um+|so|and|but|well|now)[,.!]?\s+)+/i;

// Clearly a new question, whatever else it says.
const NEW_QUESTION = [
  /\bhow did you handle it when\b/,
  /\b(?:tell|telling) (?:me|us) about (?:a time|an? (?:example|situation|project|experience))\b/,
  /\b(?:give|share|walk) (?:me |us )?(?:an? |another )?(?:example|time|situation)\b(?! of (?:that|it|this)\b)/,
  /\bdescribe (?:a|an) (?:time|situation|project|experience)\b/,
  /\b(?:a|another) time (?:when|where) you\b/,
  /\btell (?:me|us) (?:a (?:little )?(?:bit )?|more )?about (?:yourself|you)\b/, /\bintroduce yourself\b/, /\bwalk (?:me|us) through your (?:resume|background)\b/,
  /\bwhy (?:do|did|would) you want to (?:work|join|intern|apply)\b/, /\bwhy should we hire you\b/, /\bwhere do you see yourself\b/,
  /\bwhat (?:are|is) your (?:greatest |biggest |main )?(?:strengths?|weakness(?:es)?)\b/,
  /\bdo you have (?:any )?questions\b/,
  /\bwhat (?:is|are) (?:a|an)\b/, // "What is a Halbach array?": a new technical question
];

// Follow-ups, however long the line.
const STRONG = [
  /^(?:and |so |okay |ok )?what (?:was|were) the (?:result|outcome|impact|numbers?)\??$/, // just that short question, nothing else
  /\b(?:and )?then what\b/, /\bwhat happened (?:next|after(?:wards?)?|then|in the end|after that)\b/, /\bwhat did you do (?:next|after that|then|about (?:it|that))\b/,
  /\bwhat would you (?:do|have done|change) differently\b/, /\bwould you (?:do|change) (?:anything|it|that|something) differently\b/,
  /\bif you (?:could|had to) do (?:it|that|this|the project) (?:again|over)\b/, /\blooking back\b/, /\bin hindsight\b/,
  /\b(?:go|dive|dig|get) (?:a (?:little )?(?:bit )?)?deeper\b/, /\b(?:elaborate|expand) (?:on|a (?:little )?bit|a little|more)\b/, /\b(?:can|could) you elaborate\b/,
  /\b(?:tell|say) (?:me |us )?(?:a (?:little )?(?:bit )?)?more about (?:that|it|this|those|the|how|why|what)\b/, /\b(?:tell|say) (?:me |us )?(?:a (?:little )?(?:bit )?)?more\s*$/,
  /\bgo into (?:more|a (?:little )?bit more|some more) detail\b/, /\bmore details? (?:on|about) (?:that|it|this|how|why)\b/,
  /\bwalk (?:me|us) through (?:that|it|this|how you (?:did|built|made|tested|measured|fixed|decided|solved|got))\b/,
  /\bhow did (?:the team|your team|your manager|your boss|your lead|they|people|it|that) (?:react|respond|take it|feel|go)\b/,
  /\b(?:did|does) (?:it|that|this) (?:work|help|fix it)\b/, /\bhow long did (?:that|it|this) take\b/, /\bwho else was (?:involved|on (?:it|that|the team))\b/,
  /\bwhat do you mean (?:by|when)\b/, /\bwhat does that mean\b/, /\b(?:can|could) you clarify\b/,
  /\bwhy (?:that|this one|not)\b(?! (?:company|role|job|position))/,
  /^(?:the|your|and the|and your) (?:result|results|outcome|impact|numbers?|takeaway|lesson)$/, // "And the result?"
];

// Follow-up openings that need a word pointing back ("that", "it", "this", "there") to count.
const NEEDS_REF = [
  /\bhow did you (?:measure|quantify|track|know|validate|verify|test|prove|calculate|figure|decide|choose|pick|get to|come up with|arrive at|handle|fix|solve|deal with|convince)\b/,
  /\bwhy did you (?:choose|pick|decide|go with|use|opt|select|want|do)\b/,
  /\bwhat (?:was|were) (?:the|your) (?:result|results|outcome|impact|takeaway|role|hardest part|biggest challenge|lesson|tradeoffs?|trade offs?|numbers?|reasoning)\b/,
  /\bwhat did you learn\b/, /\bwhat (?:was|is) the (?:tradeoff|trade off|alternative)\b/, /\bwhat made you (?:choose|pick|decide|go with)\b/,
  /\bhow (?:did|do) you (?:feel|think) about (?:that|it|this)\b/, /\bwhat (?:other|else) (?:options|approaches|alternatives)\b/,
];

// A word that points back at what she just said. Not "that you..." (a new question: "a project that you're proud of"),
// not "this role" or "this company" (the job), not "what is it like".
const REF = /\b(?:that(?! (?:i|you|we|they|he|she|you're|youre|was|is)\b)|it(?! (?:when|if|like|true|possible|okay|ok)\b)|this(?! (?:role|company|position|job|team|internship|opportunity|program|week|year|summer|semester|kind|major|type|sort)\b)|those|these|there|then|the project)\b/;

const words = (t) => String(t).trim().split(/\s+/).filter(Boolean).length;

// text: their latest line. hasContext: an answer was shown in this call (there is something to follow up on).
// Returns '' (not a follow-up) or a short reason ('strong', 'ref', 'short'), for perf.log.
function followUpKind(text, { hasContext = true } = {}) {
  if (!hasContext) return '';
  let t = String(text || '').toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
  if (!t) return '';
  t = t.replace(LEAD, '').trim();
  // Only the last question in the line: "That's cool. So how did you measure that?"
  const parts = t.split(/(?<=[.!?])\s+/).filter(Boolean);
  const asks = parts.filter((p) => /\?\s*$/.test(p));
  const q = (asks.length ? asks[asks.length - 1] : parts[parts.length - 1] || t).replace(LEAD, '').replace(/[?.!]+\s*$/, '').trim();
  if (!q || NEW_QUESTION.some((re) => re.test(q))) return '';
  if (STRONG.some((re) => re.test(q))) return 'strong';
  const ref = REF.test(q);
  if (ref && NEEDS_REF.some((re) => re.test(q))) return 'ref';
  // Very short questions that point back: "Why that?", "How so?", "And the result?", "Was it hard?"
  const n = words(q);
  if (n <= 3 && /^(?:how so|why so|and (?:the |your )?\w+|what for|like what|such as|for example|how come|meaning)\b/.test(q)) return 'short';
  if (n <= 9 && ref && /^(?:how|why|what|was|were|did|do|does|is|and|so|can|could|would)\b/.test(q) && !/\byourself\b/.test(q) && (n <= 6 || !/\byour\b/.test(q))) return 'short';
  return '';
}

const isFollowUp = (text, opts) => Boolean(followUpKind(text, opts));

// What she said in her last answer, for the AI: her last few lines (newest last), at most about `maxWords` words.
function herLastLines(transcript = [], { maxWords = 140, since = 0 } = {}) {
  const out = []; let n = 0;
  for (let i = transcript.length - 1; i >= 0; i--) {
    const t = transcript[i];
    if (t.speaker === 'them') { if (out.length) break; continue; } // her lines right before their follow-up
    if (since && t.end && t.end < since) break;
    const w = String(t.text || '').split(/\s+/).filter(Boolean);
    if (!w.length) continue;
    out.unshift(w.slice(-Math.max(0, maxWords - n)).join(' ')); n += w.length;
    if (n >= maxWords) break;
  }
  return out.join(' ').trim();
}

module.exports = { followUpKind, isFollowUp, herLastLines };
