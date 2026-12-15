const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { parseQA, cuesFrom } = require('../src/main/qaimport');
const { Interviews } = require('../src/main/interviews');

const SAMPLE = [
  'ASP Final Round Prep',
  '',
  'Part 1. Questions for anyone',
  '',
  '1. Tell me about yourself. [Q1]',
  '',
  'I study electrical engineering at UCI. I build the levitation board for HyperXite.',
  '',
  'Likely follow-ups',
  '',
  '“Why HyperXite?” (John)',
  '',
  'I wanted hands-on hardware work.',
  '',
  '“What was hardest?” (Anyone)',
  '',
  'Getting the board to pass test.',
  '',
  '2. Walk me through a time something went wrong on a hardware project that you were leading',
  'for the team. [Q2]',
  '',
  'The first enclosure gave low readings. I covered the holes and the readings went up.',
  'My steps were',
  '1. Find the cause',
  '2. Fix it',
  '',
  'Question to ask:',
  '“Is the plasma supply in house?”',
  '',
  'Part 2. Questions to ask them',
  '',
  '1. What does a normal day look like?',
  '2. How is the team split?',
  '',
  'Part 3. Plain explainers',
  '',
  '1. What is a capacitor? A part that stores charge.',
  '',
  'Appendix',
  '',
  '1. Is this skipped?',
].join('\n');

test('reads numbered questions, answers and quoted follow-ups', () => {
  const r = parseQA(SAMPLE);
  assert.equal(r.questions.length, 2);
  const [a, b] = r.questions;
  assert.equal(a.text, 'Tell me about yourself.');
  assert.equal(a.ref, 'Q1');
  assert.match(a.answer, /^I study electrical engineering at UCI\./);
  assert.doesNotMatch(a.answer, /Why HyperXite/);
  assert.equal(a.followUps.length, 2);
  assert.deepEqual(a.followUps.map((f) => [f.text, f.who]), [['Why HyperXite?', 'John'], ['What was hardest?', 'Anyone']]);
  assert.equal(a.followUps[0].answer, 'I wanted hands-on hardware work.');
  // Wrapped title is joined, and a list inside the answer stays in the answer.
  assert.equal(b.text, 'Walk me through a time something went wrong on a hardware project that you were leading for the team.');
  assert.equal(b.ref, 'Q2');
  assert.match(b.answer, /Find the cause/);
  // A quoted line after "Question to ask:" is not a follow-up.
  assert.equal(b.followUps.length, 0);
  assert.deepEqual(r.askThem, ['What does a normal day look like?', 'How is the team split?']);
  assert.ok(r.skipped.some((s) => /Plain explainers/.test(s)));
  assert.ok(r.skipped.some((s) => /Appendix/.test(s)));
});

test('a stray PDF glyph after a closing quote keeps the follow-up', () => {
  const r = parseQA('1. What is power factor?\n\nIt is real power over apparent power.\n\nLikely follow-ups\n\n“How does it relate to cos ?”φ (John)\n\nFor a pure sine wave it equals cos φ.');
  assert.equal(r.questions[0].followUps.length, 1);
  assert.equal(r.questions[0].followUps[0].who, 'John');
  assert.match(r.questions[0].followUps[0].text, /cos φ\?$/);
});

test('reads Q and A and markdown heading formats', () => {
  const qa = parseQA('Q: Why this company?\nA: Your work on test tools.\n\nQ: When can you start?\nA: June 2027.');
  assert.deepEqual(qa.questions.map((q) => [q.text, q.answer]), [['Why this company?', 'Your work on test tools.'], ['When can you start?', 'June 2027.']]);
  const md = parseQA('## Part 1. Technical questions for Sourov\n\n### 1. **What is a PCB stackup?**\n\nThe order of copper and core layers.\n\n**Likely follow-ups**\n\n> “Why four layers?” (Sourov)\n\nOne full ground layer.');
  assert.equal(md.questions.length, 1);
  assert.equal(md.questions[0].text, 'What is a PCB stackup?');
  assert.equal(md.questions[0].for, 'Sourov');
  assert.equal(md.questions[0].followUps[0].answer, 'One full ground layer.');
});

test('text with no questions gives nothing', () => {
  const r = parseQA('Just some notes.\nNothing numbered here.');
  assert.equal(r.questions.length, 0);
});

test('cues are short lines from the answer', () => {
  const c = cuesFrom('So I study EE at UCI. And I build boards. I like hardware. I want to learn more. Extra.');
  assert.equal(c.length, 4);
  assert.ok(c.every((x) => x.split(/\s+/).length <= 8));
  assert.ok(!/^so\b/i.test(c[0]));
});

test('import keeps her own answers and is safe to run twice', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rm-qa-'));
  const ivs = new Interviews(dir);
  const iv = ivs.upsertInterview({ company: 'ASP', stage: 'final' });
  const [mine] = ivs.addQuestions(iv.id, ['Tell me about yourself.'], 'mine');
  ivs.keepAnswer(iv.id, mine.id, { cues: ['My own words'], full: 'My own words.' });
  const parsed = parseQA(SAMPLE);
  const r1 = ivs.importQA(iv.id, parsed);
  const qs = ivs.data.interviews.find((x) => x.id === iv.id).questions;
  const top = qs.filter((q) => !q.parentId);
  assert.equal(top.length, 2); // the same question was not added twice
  const me = top.find((q) => q.id === mine.id);
  assert.equal(me.answer.full, 'My own words.'); // her kept answer stays
  assert.equal(r1.samples, 1); // the file's answer sits next to it as a sample
  assert.equal(r1.questions, 1);
  assert.equal(r1.followUps, 2);
  assert.equal(r1.ask, 2);
  // Follow-ups come right after their question.
  const i = qs.findIndex((q) => q.id === mine.id);
  assert.equal(qs[i + 1].parentId, mine.id);
  assert.equal(qs[i + 1].askedBy, 'John');
  assert.equal(qs[i + 1].answer.full, 'I wanted hands-on hardware work.');
  const other = top.find((q) => q.id !== mine.id);
  assert.match(other.answer.full, /first enclosure/);
  // Saved to disk.
  const disk = JSON.parse(fs.readFileSync(path.join(dir, 'interviews.json'), 'utf8'));
  assert.equal(disk.interviews[0].questions.length, qs.length);
  // Running it again adds nothing new.
  const before = qs.length;
  const r2 = ivs.importQA(iv.id, parseQA(SAMPLE));
  assert.equal(ivs.data.interviews.find((x) => x.id === iv.id).questions.length, before);
  assert.equal(r2.questions + r2.followUps + r2.ask, 0);
});
