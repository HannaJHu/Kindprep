// Pictures: Diagram practice (Practice > Diagrams), and Screen help on the Live call page.
// Screen help captures only when you click, press its key, or turn on Capture by itself in Settings (off by default).
(function () {
  const $ = (id) => document.getElementById(id);
  const api = window.rm;
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const warn = (m) => window.RM && window.RM.warn(m);
  // Screen help's state (used by the key check below too).
  let S = {}; let busy = false; let answer = ''; let shotUrl = ''; let autoTimer = 0; let held = false; let heldT = 0;

  // Pictures are shown from Blob URLs (the page only allows self and blob: images). One read per file.
  const files = new Map(); // file -> Promise of { url } or null. Only the Blob URL stays, not the picture's data, so memory stays small.
  function blobUrl(data, mime) {
    const bin = atob(data); const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return URL.createObjectURL(new Blob([bytes], { type: mime }));
  }
  function loadFile(file) {
    if (!files.has(file)) {
      const p = Promise.resolve().then(() => api.vision.picture(file))
        .then((r) => (r && r.ok ? { url: blobUrl(r.data, r.mime) } : null))
        .catch(() => null)
        .then((x) => { if (!x) files.delete(file); return x; }); // a missing picture can be tried again later
      files.set(file, p);
    }
    return files.get(file);
  }
  async function showPicture(img, file) {
    const x = await loadFile(file);
    if (x) img.src = x.url; else { img.alt = 'This picture is missing'; img.closest('figure')?.classList.add('missing'); }
  }

  // A picture at full size, over the page. Click anywhere or press Escape to close.
  let zoomBox = null; let zoomFrom = null;
  const HINT_FIT = 'Click the picture to make it bigger. Click outside it or press Escape to go back.';
  const HINT_BIG = 'Scroll to look around. Click the picture to make it bigger again. Click outside it or press Escape to go back.';
  const HINT_MAX = 'Scroll to look around. Click the picture to make it fit again. Click outside it or press Escape to go back.';
  function zoom(src) {
    if (!src) return;
    if (!zoomBox) {
      zoomBox = document.createElement('div'); zoomBox.className = 'piczoom'; zoomBox.hidden = true;
      zoomBox.setAttribute('role', 'dialog'); zoomBox.setAttribute('aria-modal', 'true'); zoomBox.setAttribute('aria-label', 'Full picture. Click or press Escape to close.');
      zoomBox.tabIndex = -1; zoomBox.innerHTML = `<div class="piczoomwrap"><img alt="The full picture"></div><p class="small">${HINT_FIT}</p>`;
      // Click the picture: twice as big, and you can scroll around it. Click again: back to fit. Click outside: close.
      zoomBox.addEventListener('click', (e) => {
        const img = zoomBox.querySelector('img');
        if (e.target !== img) { closeZoom(); return; }
        const hint = zoomBox.querySelector('p');
        // Three sizes: fit, twice as big, four times as big (for small labels on a dense schematic).
        if (zoomBox.dataset.level === '2') { zoomBox.classList.remove('big'); zoomBox.dataset.level = '0'; img.style.width = ''; hint.textContent = HINT_FIT; return; }
        const r = img.getBoundingClientRect(); const fx = (e.clientX - r.left) / r.width; const fy = (e.clientY - r.top) / r.height;
        const up = zoomBox.dataset.level === '1' ? 2 : 1;
        zoomBox.classList.add('big'); zoomBox.dataset.level = String(up); img.style.width = `${Math.round(r.width * 2)}px`; hint.textContent = up === 2 ? HINT_MAX : HINT_BIG;
        const wrap = zoomBox.querySelector('.piczoomwrap'); // keep the spot you clicked in the middle
        wrap.scrollLeft = fx * img.offsetWidth - wrap.clientWidth / 2; wrap.scrollTop = fy * img.offsetHeight - wrap.clientHeight / 2;
      });
      // Escape closes it; Tab stays on it, so focus doesn't wander behind the dark cover.
      document.addEventListener('keydown', (e) => { if (!zoomBox || zoomBox.hidden) return; if (e.key === 'Escape') closeZoom(); else if (e.key === 'Tab') { e.preventDefault(); zoomBox.focus(); } });
      document.body.appendChild(zoomBox);
    }
    zoomFrom = document.activeElement; zoomBox.classList.remove('big'); zoomBox.dataset.level = '0'; zoomBox.querySelector('p').textContent = HINT_FIT; const img = zoomBox.querySelector('img'); img.style.width = ''; img.src = src; zoomBox.hidden = false; zoomBox.focus();
  }
  function closeZoom() { zoomBox.hidden = true; if (zoomFrom && zoomFrom.focus) zoomFrom.focus(); zoomFrom = null; }
  async function zoomFile(file) { const x = await loadFile(file); if (x) zoom(x.url); else warn('This picture is missing.'); }

  // Pictures need a Claude, Gemini or ChatGPT key. Say so before anything is clicked, not after a wait.
  function hasKey() { const R = window.RM || {}; const k = R.KEYS || {}; if (!Object.keys(k).length) return true; return Boolean(k.anthropic || k.gemini || k.openai); }
  const picKey = () => hasKey() || Boolean(window.RM && window.RM.S && window.RM.S.useCodex); // Diagram practice can use Codex too
  document.addEventListener('click', (e) => { if (e.target.closest('[data-keysgo]')) { window.RM.showTab('settings'); if (window.setSection) window.setSection('keys'); } });
  function keyCheck() {
    const ok = hasKey(); const pk = picKey(); screenFacts();
    $('picKeyNote').hidden = pk; $('screenKeyMissing').hidden = ok || !S.screenHelp;
    $('picAsk').disabled = !pk || !D.image || D.busy; $('screenGo').disabled = !ok || busy;
    return ok;
  }

  // Screen help with no fact sheet and no interview picked gives general answers: say so.
  function screenFacts() { const S0 = (window.RM && window.RM.S) || {}; const n = $('screenFactsNote'); if (n) n.hidden = !S.screenHelp || Boolean(liveNow() || String(S0.factSheet || '').trim() || String(S0.resumeText || '').trim()); }

  // The interview picked on the Live call page (the one Screen help uses).
  const liveNow = () => (($('liveIv') && $('liveIv').value) || '').split('|')[0] || '';

  // ---------- Diagram practice ----------
  const D = { image: null, file: '', qId: '', list: [], i: 0, url: '', saved: false, ask: 0, busy: false, from: null, own: null, savedIds: [], savedIv: '' };
  let ownUrl = ''; // Blob URL made for a picked or pasted picture. Saved pictures keep theirs in the cache.

  // Which interview's prep to use, and where Save puts the questions.
  async function fillIv(prefer) {
    let st = null; try { st = await api.iv.state(); } catch { return; }
    const list = (st && st.interviews) || [];
    const want = prefer || $('picIv').value || liveNow() || st.activeInterview || '';
    const stage = (x) => (st.stages && st.stages[x.stage]) || '';
    $('picIv').innerHTML = list.length
      ? list.map((x) => `<option value="${esc(x.id)}">${esc(x.company)}${stage(x) ? ` · ${esc(stage(x))}` : ''}</option>`).join('')
      : '<option value="">No interview yet (uses your fact sheet)</option>';
    if (list.some((x) => x.id === want)) $('picIv').value = want;
    saveLabel(); factsNote(); savedPics(list.find((x) => x.id === $('picIv').value)); keyCheck();
  }
  const ivName = () => { const o = $('picIv').selectedOptions[0]; return o && o.value ? o.textContent : ''; };
  function saveLabel() {
    if (D.saved) return;
    const n = ivName();
    $('picSave').textContent = n ? `Save these questions to ${n}` : 'Save these questions to my interview';
    $('picSave').disabled = !n;
    if (!n && !D.list.length) return;
    $('picSaveState').textContent = n ? '' : 'Add an interview on My interviews to save these.';
  }
  function factsNote() { const S0 = (window.RM && window.RM.S) || {}; $('picFactsNote').hidden = Boolean(String(S0.factSheet || '').trim() || String(S0.resumeText || '').trim()); }
  $('picIv').addEventListener('change', () => { D.saved = false; $('picSaveState').textContent = ''; saveLabel(); fillIv(); });
  $('picFactsGo').addEventListener('click', () => window.RM.showTab('facts'));
  $('picPdfGo').addEventListener('click', () => window.RM.showTab('questions'));
  // The pictures already in this interview's questions (from a PDF or added by hand), to practice with in one click.
  function savedPics(iv) {
    const seen = new Set(); const pics = [];
    for (const q of (iv && iv.questions) || []) for (const p of q.pictures || []) if (!seen.has(p.file)) { seen.add(p.file); pics.push({ file: p.file, qId: q.id, text: q.text }); }
    const box = $('picSaved');
    if (!pics.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = `<p class="small"><b>Or pick a picture from ${esc(ivName())} (${pics.length})</b> <span class="muted">Point at one to see its question.</span></p><div class="pracpicrow">${pics.slice(0, 60).map((p) => `<button class="qpicopen pracpick" data-savedpic="${esc(p.file)}" data-q="${esc(p.qId)}" title="${esc(p.text.slice(0, 120))}" aria-label="Practice with the picture for: ${esc(p.text.slice(0, 120))}"><img data-pic="${esc(p.file)}" alt="" loading="lazy" decoding="async"></button>`).join('')}</div>`;
    // Load each small picture only when it scrolls into view, so the page opens fast.
    const seeIt = new IntersectionObserver((es) => es.forEach((x) => { if (x.isIntersecting) { seeIt.unobserve(x.target); showPicture(x.target, x.target.dataset.pic); } }), { root: box.querySelector('.pracpicrow') });
    box.querySelectorAll('img[data-pic]').forEach((img) => seeIt.observe(img));
    box.querySelectorAll('[data-savedpic]').forEach((b) => b.addEventListener('click', () => {
      const p = pics.find((x) => x.file === b.dataset.savedpic && x.qId === b.dataset.q);
      openPicture({ file: b.dataset.savedpic, ivId: $('picIv').value, qId: b.dataset.q, note: p ? p.text : '', from: 'strip' });
    }));
  }

  function setPicture(image, url) {
    if (ownUrl && ownUrl !== url) { URL.revokeObjectURL(ownUrl); ownUrl = ''; }
    if (D.busy) api.vision.diagramStop(); // an answer still on its way belongs to the old picture
    D.ask++; D.busy = false; $('picStop').hidden = true;
    D.image = image; D.url = url; D.list = []; D.i = 0; D.saved = false; D.own = null; D.savedIds = []; $('picUndo').hidden = true;
    $('picImg').src = url; $('picQThumb').src = url; $('picBox').hidden = false; $('picAsk').disabled = !picKey(); $('picAsk').textContent = 'Ask me about it';
    $('picQCard').hidden = true; $('picSaveState').textContent = '';
    $('picState').textContent = picKey() ? 'Now click Ask me about it.' : 'Add an AI key first (see the note above).';
  }
  function useData(data, mime) {
    D.file = ''; D.qId = ''; D.from = null; $('picBack').hidden = true; $('picBack2').hidden = true;
    const u = blobUrl(data, mime); setPicture({ data, mime }, u); ownUrl = u;
    fillIv();
  }

  $('picPick').addEventListener('click', async () => {
    const r = await api.vision.pickImage();
    if (r.canceled) return;
    if (!r.ok) { $('picState').textContent = r.error; return; }
    useData(r.data, r.mime);
  });
  // Paste a screenshot anywhere on the Diagrams page.
  document.addEventListener('paste', (e) => {
    if (!$('tab-diagram').classList.contains('on')) return;
    const item = [...(e.clipboardData?.items || [])].find((x) => x.kind === 'file' && /^image\/(png|jpeg|webp|gif)$/.test(x.type));
    if (!item) return;
    e.preventDefault();
    const f = item.getAsFile();
    if (!f || f.size > 10 * 1024 * 1024) { $('picState').textContent = 'That picture is too big (over 10 MB).'; return; }
    const rd = new FileReader();
    rd.onload = () => { const s = String(rd.result); useData(s.slice(s.indexOf(',') + 1), item.type); };
    rd.readAsDataURL(f);
  });

  $('picAsk').addEventListener('click', async () => {
    keyCheck(); if (!D.image || !picKey()) return;
    const mine = ++D.ask;
    D.busy = true; $('picAsk').disabled = true; $('picStop').hidden = false; $('picState').textContent = 'Looking at the picture. This takes a few seconds.';
    const slow = setTimeout(() => { if (mine === D.ask) $('picState').textContent = 'Still working. The AI is slow right now. Click Stop to cancel.'; }, 12000);
    try {
      const r = await api.vision.diagram($('picIv').value, D.image, $('picNote').value.trim() || (D.own ? D.own.q : ''));
      if (mine !== D.ask || r.canceled) return; // a new picture was picked, or Stop was clicked
      if (!r.ok) { $('picState').textContent = r.error; return; }
      D.list = D.own ? [D.own, ...r.questions] : r.questions; D.i = D.own ? 1 : 0; D.saved = false; D.savedIds = []; $('picUndo').hidden = true;
      $('picState').textContent = `${r.questions.length} new questions ready below.`;
      $('picAsk').textContent = 'Ask new questions (replaces these)';
      showQ(); saveLabel();
      $('picQCard').hidden = false; $('picQCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } finally { clearTimeout(slow); if (mine === D.ask) { D.busy = false; $('picStop').hidden = true; $('picAsk').disabled = !D.image || !picKey(); } }
  });
  $('picStop').addEventListener('click', () => { api.vision.diagramStop(); D.ask++; D.busy = false; $('picStop').hidden = true; $('picAsk').disabled = !D.image || !picKey(); $('picState').textContent = `Stopped. Click ${$('picAsk').textContent} to try again.`; });
  function backToQuestions() {
    const f = D.from; if (!f) return;
    window.RM.showTab('questions');
    if (window.IV && window.IV.showQuestion) window.IV.showQuestion(f.ivId, f.qId);
  }
  $('picBackBtn').addEventListener('click', backToQuestions);
  $('picBack2').addEventListener('click', backToQuestions);
  function showQ() {
    const q = D.list[D.i]; if (!q) return;
    $('picCount').textContent = `Question ${D.i + 1} of ${D.list.length}`;
    $('picQ').textContent = q.q;
    $('picWhere').textContent = q.where ? `Look at ${q.where}` : '';
    $('picWhere').hidden = !q.where;
    $('picMine').value = ''; $('picModel').hidden = true; $('picModel').textContent = ''; $('picHint').hidden = true;
    $('picNext').textContent = D.i + 1 < D.list.length ? 'Next question' : 'Back to question 1'; $('picNext').hidden = D.list.length < 2;
    $('picSave').hidden = !D.list.some((x) => !x.own); // the file's own question is already in the list
    $('picBack2').hidden = !D.from; $('picBack2').textContent = D.from && D.from.strip ? 'Show its question in the list' : 'Back to my questions';
  }
  $('picQThumbBtn').addEventListener('click', () => zoom(D.url));
  $('picZoom').addEventListener('click', () => zoom(D.url));
  $('picShow').addEventListener('click', () => {
    const q = D.list[D.i]; if (!q) return;
    // First click with nothing typed: a nudge. Second click shows it anyway.
    if (!$('picMine').value.trim() && $('picHint').hidden) { $('picHint').hidden = false; $('picMine').focus(); return; }
    $('picHint').hidden = true;
    $('picModel').textContent = q.answer || (q.own ? 'Your file has no answer for this question yet. Click More questions about this picture for ones with model answers.' : 'The AI gave no model answer for this one. Try the next question.');
    $('picModel').hidden = false;
  });
  $('picNext').addEventListener('click', () => { D.i = D.i + 1 < D.list.length ? D.i + 1 : 0; showQ(); $('picMine').focus(); });
  $('picSave').addEventListener('click', async () => {
    const ivId = $('picIv').value;
    if (!D.list.length || D.saved || !ivId) return;
    $('picSave').disabled = true; $('picSaveState').textContent = 'Saving...';
    const image = D.file ? { file: D.file } : D.image;
    const r = await api.vision.saveQuestions(ivId, image, D.list.filter((x) => !x.own), null);
    if (!r.ok) { $('picSave').disabled = false; $('picSaveState').textContent = r.error; return; }
    D.saved = true; D.savedIds = r.ids || []; D.savedIv = r.ivId || ivId; $('picSave').textContent = `Saved to ${ivName() || 'my interview'}`;
    $('picSaveState').textContent = r.added ? `Added ${r.added} questions to Interview questions, with this picture. You can practice them like any other question.` : 'They were already there.';
    $('picUndo').hidden = !D.savedIds.length;
    if (window.IV && window.IV.reload) window.IV.reload();
  });

  // Undo save: takes back only the questions this Save added.
  $('picUndo').addEventListener('click', async () => {
    if (!D.savedIds.length) return;
    await api.vision.unsaveQuestions(D.savedIv, D.savedIds);
    D.saved = false; D.savedIds = []; $('picUndo').hidden = true; saveLabel();
    $('picSaveState').textContent = 'Took them back out.';
    if (window.IV && window.IV.reload) window.IV.reload();
  });

  // Opened from a question's picture on the Interview questions page. With own (that question and the file's
  // answer), it opens on that question first; Ask adds more questions about the picture. Without it, it asks right away.
  // from: 'strip' when picked from the row of saved pictures; otherwise the question it was opened from.
  async function openPicture({ file, ivId, qId, note, from = undefined, own = null }) {
    const x = await loadFile(file);
    if (!x) { warn('This picture is missing.'); return; }
    setPicture({ file }, x.url); // the main process reads the file itself, so the page doesn't keep a copy
    D.file = file; D.qId = qId || '';
    D.from = qId ? { ivId, qId, strip: from === 'strip' } : null;
    $('picBack').hidden = !D.from || D.from.strip;
    await fillIv(ivId);
    window.RM.showTab('diagram');
    if (own && own.q) {
      D.own = own; D.list = [own]; D.i = 0; $('picNote').value = '';
      $('picAsk').textContent = 'More questions about this picture';
      $('picState').textContent = 'This is your question from the list. Click More questions about this picture for new ones.';
      showQ(); saveLabel(); $('picQCard').hidden = false; keyCheck(); $('picMine').focus();
      return;
    }
    $('picNote').value = note ? String(note).slice(0, 300) : '';
    if (picKey()) $('picAsk').click(); else keyCheck();
  }
  fillIv();
  // Fresh list each time the Diagrams page opens, so a new interview shows up.
  new MutationObserver(() => { if ($('tab-diagram').classList.contains('on')) fillIv(); }).observe($('tab-diagram'), { attributes: true, attributeFilter: ['class'] });

  // ---------- Screen help ----------
  function settings(s) {
    S = s || {};
    const on = Boolean(S.screenHelp);
    $('screenHelpOn').checked = on;
    $('screenTools').hidden = !on; $('screenOffNote').hidden = on;
    $('screenReminder').hidden = !on || Boolean(S.screenHelpSeen);
    $('screenRule').hidden = !on || !S.screenHelpSeen; // the reminder stays as one short line
    const hold = S.screenMode === 'hold';
    $('screenGo').textContent = hold ? 'Capture screen' : 'Capture and answer question';
    $('screenIntroBtn').textContent = $('screenGo').textContent;
    $('screenNow').hidden = !hold || !held;
    const key = S.screenAccelerator;
    $('screenKeyNote').innerHTML = (key ? `During a Live call, press <kbd>${esc(key)}</kbd> from Zoom or Teams. It sends the question typed above too.${hold ? ' Press once to capture. Press again to answer.' : ''} ` : '')
      + 'During a call the answer also shows in the captions.'
      + ` To stop an answer, click Stop${S.panicAccelerator ? ` or press <kbd>${esc(S.panicAccelerator)}</kbd> (it hides the captions too)` : ''}.`;
    $('screenAutoStop').hidden = !(on && S.screenAuto);
    $('screenWhen').textContent = S.screenAuto
      ? 'Capture by itself is on. During a call Kindprep checks the screen every 10 seconds, and a red sign shows over every app.'
      : `Not capturing now. Kindprep captures only when you click${key ? ` or press ${key}` : ''}.`;
    $('screenAuto').disabled = !on; $('screenAutoNote').hidden = on;
    keyCheck();
    autoLoop();
  }
  $('screenHelpOn').addEventListener('change', () => {
    // Turning it on shows the reminder again, so it's there before each interview.
    if (!$('screenHelpOn').checked) api.vision.screenStop(); // off means off: an answer on its way stops too
    window.RM.save($('screenHelpOn').checked ? { screenHelp: true, screenHelpSeen: false } : { screenHelp: false, screenAuto: false });
  });
  $('screenReminderOk').addEventListener('click', () => window.RM.save({ screenHelpSeen: true }));
  $('screenReminderOff').addEventListener('click', () => window.RM.save({ screenHelp: false, screenAuto: false }));
  $('screenMore').addEventListener('click', () => { window.RM.showTab('settings'); if (window.setSection) window.setSection('trigger'); setTimeout(() => $('screenSettings')?.scrollIntoView({ block: 'start' }), 60); });
  let qT = 0;
  $('screenQ').addEventListener('input', () => { clearTimeout(qT); qT = setTimeout(() => api.vision.setQuestion($('screenQ').value.trim()), 150); });
  $('screenQ').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $(held && S.screenMode === 'hold' ? 'screenNow' : 'screenGo').click(); } });

  async function go(mode) {
    if ((busy && mode !== 'hold') || !keyCheck()) return;
    const r = await api.vision.screenGo(liveNow(), $('screenQ').value.trim(), mode);
    if (r && !r.ok && !r.canceled && r.error) { busy = false; $('screenGo').disabled = !hasKey(); $('screenState').textContent = r.error; }
  }
  $('screenGo').addEventListener('click', () => go(S.screenMode === 'hold' ? 'hold' : 'answer'));
  $('screenNow').addEventListener('click', () => go('held'));
  $('screenShotZoom').addEventListener('click', () => zoom(shotUrl));
  $('screenStop').addEventListener('click', () => api.vision.screenStop());
  $('screenAutoStop').addEventListener('click', () => window.RM.save({ screenAuto: false }));
  $('screenFactsGo').addEventListener('click', () => window.RM.showTab('facts'));
  $('liveIv') && $('liveIv').addEventListener('change', screenFacts);
  let slowT = 0;

  // A short sign inside Kindprep after each capture (the sign over every app comes from the main process).
  let flashT = 0;
  function flash() {
    clearTimeout(flashT);
    $('captureSignText').textContent = 'Kindprep took one screenshot'; $('captureSign').hidden = false;
    flashT = setTimeout(() => { $('captureSign').hidden = true; }, 1500);
  }

  api.onScreenHelp((m) => {
    if (!m) return;
    if (m.state === 'shot') {
      flash();
      if (shotUrl) URL.revokeObjectURL(shotUrl);
      shotUrl = blobUrl(m.image.data, m.image.mime); $('screenShot').src = shotUrl;
      $('screenOut').hidden = false;
      if (m.held) {
        held = true;
        $('screenAnswer').textContent = '';
        $('screenState').textContent = 'Screenshot taken. Type their question if you like, then click Answer from this screenshot.';
        $('screenNow').hidden = false;
        clearTimeout(heldT); // the saved screenshot is kept 3 minutes, like the key
        heldT = setTimeout(() => { if (held) { held = false; $('screenNow').hidden = true; $('screenState').textContent = 'That screenshot is too old. Capture again.'; } }, 180000);
      }
    } else if (m.state === 'start') {
      busy = true; answer = ''; held = false; $('screenNow').hidden = true;
      $('screenAnswer').textContent = ''; $('screenOut').hidden = false;
      $('screenState').textContent = 'Answering from your prep...'; $('screenAnswer').setAttribute('aria-busy', 'true');
      $('screenGo').disabled = true; $('screenStop').hidden = false;
      clearTimeout(slowT); slowT = setTimeout(() => { if (busy && !answer) $('screenState').textContent = 'Still working. The AI is slow right now. Click Stop to cancel.'; }, 10000);
    } else if (m.state === 'text') {
      answer += m.text; $('screenAnswer').textContent = answer; // each piece adds to the answer
      if (/^Still working/.test($('screenState').textContent)) $('screenState').textContent = 'Answering from your prep...';
    } else if (m.state === 'done') {
      busy = false; $('screenGo').disabled = !hasKey(); $('screenStop').hidden = true; clearTimeout(slowT);
      $('screenAnswer').setAttribute('aria-busy', 'false');
      $('screenState').textContent = `Answer ready below. Done in ${(m.totalMs / 1000).toFixed(1)} seconds.`;
      // The next screenshot starts with an empty question, unless she typed a new one meanwhile (or it was an automatic answer).
      if (m.from !== 'auto' && m.question === $('screenQ').value.trim()) { $('screenQ').value = ''; api.vision.setQuestion(''); }
    } else if (m.state === 'error') {
      busy = false; $('screenGo').disabled = !hasKey(); $('screenStop').hidden = true; clearTimeout(slowT); $('screenAnswer').setAttribute('aria-busy', 'false'); $('screenState').textContent = m.error;
    }
  });

  // Capture by itself: every 10 seconds a tiny look at the screen, only during a call (the main process checks).
  // A new answer only when the screen changed, never while one is on the way.
  function autoLoop() {
    if (!(S.screenHelp && S.screenAuto)) { clearInterval(autoTimer); autoTimer = 0; return; }
    if (autoTimer) return;
    autoTimer = setInterval(async () => {
      if (busy) return;
      const r = await api.vision.screenChanged(false);
      if (r && r.ok && r.changed && !busy) api.vision.screenAuto(liveNow());
    }, 10000);
  }

  // Keys can change in Settings: check again each time Live call or the Diagrams page opens.
  for (const id of ['tab-live', 'tab-diagram']) { const t = $(id); if (t) new MutationObserver(() => { if (t.classList.contains('on')) keyCheck(); }).observe(t, { attributes: true, attributeFilter: ['class'] }); }

  window.Vision = { settings, openPicture, showPicture, zoomFile };
  api.getSettings().then((s) => { if (s && !Object.keys(S).length) settings(s); }).catch(() => {});
})();
