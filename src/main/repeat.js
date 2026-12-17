// 1.0.8: how much of a text she already said out loud earlier in this call (0 to 1).
// Her lines from the last 20 seconds don't count, because she may be reading it right now.
const words = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9%.\s]/g, ' ').split(/\s+/).filter((w) => w.length > 3);

function saidShare(transcript, text, now = Date.now()) {
  const want = words(text); if (want.length < 12 || !Array.isArray(transcript)) return 0;
  const since = now - 20000; const have = new Set();
  for (const t of transcript) if (t && t.speaker === 'me' && t.end < since) for (const w of words(t.text)) have.add(w);
  if (!have.size) return 0;
  return want.filter((w) => have.has(w)).length / want.length;
}

// They already asked this follow-up (most of its words are in one of their recent lines).
function alreadyAsked(theirLines, question) {
  const qw = words(question).map((w) => w.replace(/[^a-z0-9]/g, '')).filter(Boolean);
  if (!qw.length) return false;
  return (theirLines || []).some((a) => { const s = String(a).toLowerCase(); return qw.filter((w) => s.includes(w)).length / qw.length > 0.7; });
}

// 1.0.10: earlier parts of the call that fit the question, when it points back ("earlier", "you mentioned", "go back to").
function earlierLines(all, q, now = Date.now()) {
  if (!Array.isArray(all) || !q) return [];
  const back = /\b(earlier|before|beginning|start of|you mentioned|you said|you talked about|go back|back to|remember|come back to)\b/i.test(q);
  const recentFrom = now - 4 * 60 * 1000; // the AI already reads the last minutes
  const old = all.filter((t) => t.end < recentFrom);
  if (!old.length) return [];
  const words = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 3);
  const qw = new Set(words(q).filter((w) => !['earlier', 'before', 'mentioned', 'remember', 'beginning', 'about', 'could', 'would', 'there', 'that', 'this', 'what', 'your', 'with'].includes(w)));
  if (!qw.size) return [];
  const scored = old.map((t, i) => ({ i, s: words(t.text).filter((w) => qw.has(w)).length })).filter((x) => x.s >= (back ? 1 : 3)).sort((a, b) => b.s - a.s).slice(0, back ? 3 : 1);
  return scored.sort((a, b) => a.i - b.i).map(({ i }) => ({ title: 'EARLIER IN THIS CALL (more than 4 minutes ago)',
    text: old.slice(Math.max(0, i - 1), i + 2).map((t) => `${t.speaker === 'me' ? 'ME' : 'THEM'}: ${t.text}`).join('\n') }));
}

module.exports = { saidShare, alreadyAsked, earlierLines };
