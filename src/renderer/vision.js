// Pictures: Diagram practice (Practice > Diagrams), and Screen help on the Live call page.
// Screen help captures only when you click, press its key, or turn on Capture by itself in Settings (off by default).
(function () {
  const $ = (id) => document.getElementById(id);
  const api = window.rm;
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const warn = (m) => window.RM && window.RM.warn(m);

  // Pictures are shown from Blob URLs (the page only allows self and blob: images). One read per file.
  const files = new Map(); // file -> Promise of { url, data, mime } or null
  function blobUrl(data, mime) {
    const bin = atob(data); const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return URL.createObjectURL(new Blob([bytes], { type: mime }));
  }
  function loadFile(file) {
    if (!files.has(file)) {
      const p = Promise.resolve().then(() => api.vision.picture(file))
        .then((r) => (r && r.ok ? { url: blobUrl(r.data, r.mime), data: r.data, mime: r.mime } : null))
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
  function zoom(src) {
    if (!src) return;
    if (!zoomBox) {
      zoomBox = document.createElement('div'); zoomBox.className = 'piczoom'; zoomBox.hidden = true;
      zoomBox.setAttribute('role', 'dialog'); zoomBox.setAttribute('aria-modal', 'true'); zoomBox.setAttribute('aria-label', 'Full picture. Click or press Escape to close.');
      zoomBox.tabIndex = -1; zoomBox.innerHTML = '<img alt="The full picture"><p class="small">Click anywhere or press Escape to go back</p>';
      zoomBox.addEventListener('click', closeZoom);
      // Escape closes it; Tab stays on it, so focus doesn't wander behind the dark cover.
      document.addEventListener('keydown', (e) => { if (!zoomBox || zoomBox.hidden) return; if (e.key === 'Escape') closeZoom(); else if (e.key === 'Tab') { e.preventDefault(); zoomBox.focus(); } });
      document.body.appendChild(zoomBox);
    }
    zoomFrom = document.activeElement; zoomBox.querySelector('img').src = src; zoomBox.hidden = false; zoomBox.focus();
  }
  function closeZoom() { zoomBox.hidden = true; if (zoomFrom && zoomFrom.focus) zoomFrom.focus(); zoomFrom = null; }
  async function zoomFile(file) { const x = await loadFile(file); if (x) zoom(x.url); else warn('This picture is missing.'); }

  // The interview picked on the Live call page (the one Screen help uses).
  const liveNow = () => (($('liveIv') && $('liveIv').value) || '').split('|')[0] || '';

  // ---------- Diagram practice ----------
  const D = { image: null, file: '', qId: '', list: [], i: 0, url: '', saved: false, ask: 0 };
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
    saveLabel(); factsNote();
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
  $('picIv').addEventListener('change', () => { D.saved = false; $('picSaveState').textContent = ''; saveLabel(); });

  function setPicture(image, url) {
    if (ownUrl && ownUrl !== url) { URL.revokeObjectURL(ownUrl); ownUrl = ''; }
    D.ask++; // an answer still on its way belongs to the old picture
    D.image = image; D.url = url; D.list = []; D.i = 0; D.saved = false;
    $('picImg').src = url; $('picQThumb').src = url; $('picBox').hidden = false; $('picAsk').disabled = false;
    $('picQCard').hidden = true; $('picSaveState').textContent = '';
    $('picState').textContent = 'Now click Ask me about it.';
  }
  function useData(data, mime) {
    D.file = ''; D.qId = '';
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
    if (!D.image) return;
    const mine = ++D.ask;
    $('picAsk').disabled = true; $('picState').textContent = 'Looking at the picture. This takes a few seconds.';
    try {
      const r = await api.vision.diagram($('picIv').value, D.image, $('picNote').value.trim());
      if (mine !== D.ask) return; // a new picture was picked meanwhile
      if (!r.ok) { $('picState').textContent = r.error; return; }
      D.list = r.questions; D.i = 0; D.saved = false;
      $('picState').textContent = `${r.questions.length} questions ready below.`;
      showQ(); saveLabel();
      $('picQCard').hidden = false; $('picQCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } finally { if (mine === D.ask) $('picAsk').disabled = !D.image; }
  });
  function showQ() {
    const q = D.list[D.i]; if (!q) return;
    $('picCount').textContent = `Question ${D.i + 1} of ${D.list.length}`;
    $('picQ').textContent = q.q;
    $('picWhere').textContent = q.where ? `Look at ${q.where}` : '';
    $('picWhere').hidden = !q.where;
    $('picMine').value = ''; $('picModel').hidden = true; $('picModel').textContent = ''; $('picHint').hidden = true;
    $('picNext').textContent = D.i + 1 < D.list.length ? 'Next question' : 'Start over';
    $('picSave').hidden = false;
  }
  $('picQThumbBtn').addEventListener('click', () => zoom(D.url));
  $('picZoom').addEventListener('click', () => zoom(D.url));
  $('picShow').addEventListener('click', () => {
    const q = D.list[D.i]; if (!q) return;
    // First click with nothing typed: a nudge. Second click shows it anyway.
    if (!$('picMine').value.trim() && $('picHint').hidden) { $('picHint').hidden = false; $('picMine').focus(); return; }
    $('picHint').hidden = true;
    $('picModel').textContent = q.answer || 'The AI gave no model answer for this one. Try the next question.';
    $('picModel').hidden = false;
  });
  $('picNext').addEventListener('click', () => { D.i = D.i + 1 < D.list.length ? D.i + 1 : 0; showQ(); $('picMine').focus(); });
  $('picSave').addEventListener('click', async () => {
    const ivId = $('picIv').value;
    if (!D.list.length || D.saved || !ivId) return;
    $('picSave').disabled = true; $('picSaveState').textContent = 'Saving...';
    const image = D.file ? { file: D.file } : D.image;
    const r = await api.vision.saveQuestions(ivId, image, D.list, D.qId || null);
    if (!r.ok) { $('picSave').disabled = false; $('picSaveState').textContent = r.error; return; }
    D.saved = true; $('picSave').textContent = `Saved to ${ivName() || 'my interview'}`;
    $('picSaveState').textContent = r.added ? `Added ${r.added} to Interview questions, with this picture.` : 'They were already there.';
    if (window.IV && window.IV.reload) window.IV.reload();
  });

  // Opened from a question's picture on the Interview questions page: new questions about that picture.
  async function openPicture({ file, ivId, qId, note }) {
    const x = await loadFile(file);
    if (!x) { warn('This picture is missing.'); return; }
    setPicture({ data: x.data, mime: x.mime }, x.url);
    D.file = file; D.qId = qId || '';
    $('picNote').value = note ? String(note).slice(0, 300) : '';
    await fillIv(ivId);
    window.RM.showTab('diagram');
    $('picAsk').click();
  }
  fillIv();
  // Fresh list each time the Diagrams page opens, so a new interview shows up.
  new MutationObserver(() => { if ($('tab-diagram').classList.contains('on')) fillIv(); }).observe($('tab-diagram'), { attributes: true, attributeFilter: ['class'] });

  // ---------- Screen help ----------
  let S = {}; let busy = false; let answer = ''; let shotUrl = ''; let autoTimer = 0; let held = false; let heldT = 0;
  function settings(s) {
    S = s || {};
    const on = Boolean(S.screenHelp);
    $('screenHelpOn').checked = on;
    $('screenHelpOnText').textContent = on ? 'Screen help is on' : 'Screen help is off';
    $('screenTools').hidden = !on; $('screenOffNote').hidden = on;
    $('screenReminder').hidden = !on || Boolean(S.screenHelpSeen);
    const hold = S.screenMode === 'hold';
    $('screenGo').textContent = hold ? 'Capture screen' : 'Capture and answer question';
    $('screenNow').hidden = !hold || !held;
    const key = S.screenAccelerator;
    $('screenKeyNote').innerHTML = (key ? `Shortcut <kbd>${esc(key)}</kbd> works in Zoom and Teams too.${hold ? ' Press once to capture. Press again to answer.' : ''} ` : '')
      + 'During a call the answer also shows in the captions.';
    $('screenWhen').textContent = S.screenAuto
      ? 'Capture by itself is on. During a call Kindprep checks the screen every 10 seconds, and a red sign shows over every app.'
      : `Not capturing now. Kindprep captures only when you click${key ? ` or press ${key}` : ''}.`;
    $('screenAuto').disabled = !on;
    autoLoop();
  }
  $('screenHelpOn').addEventListener('change', () => {
    window.RM.save($('screenHelpOn').checked ? { screenHelp: true } : { screenHelp: false, screenAuto: false });
  });
  $('screenReminderOk').addEventListener('click', () => window.RM.save({ screenHelpSeen: true }));
  $('screenReminderOff').addEventListener('click', () => window.RM.save({ screenHelp: false, screenAuto: false }));
  $('screenMore').addEventListener('click', () => { window.RM.showTab('settings'); if (window.setSection) window.setSection('trigger'); setTimeout(() => $('screenSettings')?.scrollIntoView({ block: 'start' }), 60); });
  $('screenQ').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $(held && S.screenMode === 'hold' ? 'screenNow' : 'screenGo').click(); } });

  async function go(mode) {
    if (busy && mode !== 'hold') return;
    const r = await api.vision.screenGo(liveNow(), $('screenQ').value.trim(), mode);
    if (r && !r.ok && !r.canceled && r.error) { busy = false; $('screenGo').disabled = false; $('screenState').textContent = r.error; }
  }
  $('screenGo').addEventListener('click', () => go(S.screenMode === 'hold' ? 'hold' : 'answer'));
  $('screenNow').addEventListener('click', () => go('held'));
  $('screenShotZoom').addEventListener('click', () => zoom(shotUrl));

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
      $('screenGo').disabled = true;
    } else if (m.state === 'text') {
      answer += m.text; $('screenAnswer').textContent = answer; // each piece adds to the answer
    } else if (m.state === 'done') {
      busy = false; $('screenGo').disabled = false;
      $('screenAnswer').setAttribute('aria-busy', 'false');
      $('screenState').textContent = `Answer ready below. Done in ${(m.totalMs / 1000).toFixed(1)} seconds.`;
    } else if (m.state === 'error') {
      busy = false; $('screenGo').disabled = false; $('screenAnswer').setAttribute('aria-busy', 'false'); $('screenState').textContent = m.error;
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

  window.Vision = { settings, openPicture, showPicture, zoomFile };
  api.getSettings().then((s) => { if (s && !Object.keys(S).length) settings(s); }).catch(() => {});
})();
