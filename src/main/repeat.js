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

module.exports = { saidShare, alreadyAsked };
