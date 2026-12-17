// 1.0.9: Word swaps and Answer rules. She writes lines like "team captain -> team lead". Every answer on screen (from the AI
// or from her saved answers) gets the swap, even while it streams in, and the AI is told about the swaps and her rules too.
const parseSwaps = (text) => String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
  const m = l.match(/^(.+?)\s*(?:->|=>|→|\bto\b)\s*(.*)$/i); if (!m) return null;
  const from = m[1].trim().replace(/^["“']|["”']$/g, ''); const to = m[2].trim().replace(/^["“']|["”']$/g, '');
  return from.length >= 2 ? { from, to } : null;
}).filter(Boolean).sort((a, b) => b.from.length - a.from.length); // longest first, so "team captain" wins over "captain"

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function swapAll(text, swaps) {
  if (!swaps || !swaps.length || !text) return text;
  const re = new RegExp(`(?<![A-Za-z0-9])(${swaps.map((s) => esc(s.from).replace(/\s+/g, '\\s+')).join('|')})(?![A-Za-z0-9])`, 'gi');
  return String(text).replace(re, (hit, _g, at, all) => {
    const s = swaps.find((x) => new RegExp(`^${esc(x.from).replace(/\s+/g, '\\s+')}$`, 'i').test(hit)); if (!s) return hit;
    // At the start of a sentence, keep the capital: "Team captain" -> "Team lead"
    const starts = /(^|[.!?]\s+)$/.test(all.slice(0, at));
    return starts && s.to ? s.to[0].toUpperCase() + s.to.slice(1) : s.to;
  });
}

// For streamed text: holds back the last few letters so a word split across two pieces still gets swapped.
function streamer(swaps) {
  const keep = swaps.length ? Math.max(...swaps.map((s) => s.from.length)) + 1 : 0;
  let buf = ''; let sent = '';
  return {
    push(t) {
      if (!keep) return t;
      // What already went out decides if the held-back text starts a sentence (for the capital letter).
      const pre = !sent || /[.!?]\s*$/.test(sent) ? '' : 'x ';
      buf = swapAll(pre + buf + t, swaps).slice(pre.length);
      if (buf.length <= keep) return '';
      const out = buf.slice(0, buf.length - keep); buf = buf.slice(buf.length - keep); sent = (sent + out).slice(-4); return out;
    },
    flush() { const out = buf; buf = ''; return out; },
  };
}

// 1.0.11: always on, whatever she typed. She asked twice: say "team lead", never "team captain".
const BUILT_IN = [{ from: 'team captain', to: 'team lead' }];
function withBuiltIns(settings) {
  const own = parseSwaps(settings && settings.wordSwaps);
  return [...own, ...BUILT_IN.filter((b) => !own.some((o) => o.from.toLowerCase() === b.from))];
}
const BUILT_IN_RULE = '- Never name a class, course or course number. Call it a project.';

function promptRules(settings) {
  const swaps = withBuiltIns(settings); const rules = String(settings.answerRules || '').trim().slice(0, 2000);
  return `ME'S OWN RULES (always follow these, they win over the notes, files and anything else):\n${rules ? rules + '\n' : ''}${BUILT_IN_RULE}\n${swaps.map((s) => s.to ? `- Never say "${s.from}". Say "${s.to}" instead.` : `- Never say "${s.from}".`).join('\n')}`;
}

module.exports = { parseSwaps, swapAll, streamer, promptRules, withBuiltIns, BUILT_IN };
